import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './BrandText';
import { fmtWeekday, fromISO, relativeDay } from '../dates';
import { useData, type Visit } from '../store';
import { Palette, useStyles } from '../theme';
import { Btn, Card, IconTile } from './ui';

/**
 * "Clinic Suggested a New Time": shown on Today and Visits while a request has a suggested time. Accepting confirms
 * the visit in one tap (the clinic's queue updates live); "Choose Another Time" opens the booking screen to ask again.
 */
export function SuggestedTimeCard({ visit, petName, clinicName }: { visit: Visit; petName: string; clinicName: string }) {
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { acceptSuggestion } = useData();
  const [busy, setBusy] = useState(false);
  const s = visit.suggestion;
  if (!s) return null;

  const accept = async () => {
    setBusy(true);
    try {
      await acceptSuggestion(visit.id);
    } catch {
      // The store already said why (time passed, connection); the card stays so the owner can choose another time.
    } finally {
      setBusy(false);
    }
  };
  const chooseAnother = () => router.push({ pathname: '/visits/book', params: { petId: visit.petId, reschedule: visit.id } });

  return (
    <Card tone="accent" style={styles.card}>
      <View style={styles.top}>
        <IconTile emoji="🕑" size={46} />
        <View style={styles.flex}>
          <Text style={styles.kicker}>CLINIC SUGGESTED A NEW TIME</Text>
          <Text style={styles.when}>{relativeDay(fromISO(s.dateISO))} · {s.time}</Text>
          <Text style={styles.sub}>{petName} · {visit.reason} at {clinicName}</Text>
        </View>
      </View>
      <Text style={styles.asked}>You asked for {fmtWeekday(fromISO(visit.dateISO))} at {visit.time}.</Text>
      {!!s.note && (
        <View style={styles.noteBox}>
          <Text style={styles.noteLabel}>Note from the clinic</Text>
          <Text style={styles.note}>{s.note}</Text>
        </View>
      )}
      {s.expired ? (
        <>
          <Text style={styles.expired}>This suggested time has passed. Please choose another time.</Text>
          <Btn label="Choose Another Time" icon="calendar-outline" onPress={chooseAnother} />
        </>
      ) : (
        <View style={styles.row}>
          <Btn label={busy ? 'Confirming…' : 'Accept Suggested Time'} icon="checkmark-circle" onPress={() => void accept()} disabled={busy} style={styles.flex} />
          <Btn label="Choose Another Time" icon="calendar-outline" variant="secondary" onPress={chooseAnother} disabled={busy} style={styles.flex} />
        </View>
      )}
    </Card>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    card: { padding: 18, gap: 12, borderWidth: 1.5, borderColor: c.sage },
    top: { flexDirection: 'row', alignItems: 'center', gap: 13 },
    kicker: { fontSize: 11.5, fontWeight: '900', letterSpacing: 1.2, color: c.sageDark },
    when: { fontSize: 20, fontWeight: '900', color: c.text, marginTop: 2 },
    sub: { fontSize: 13, fontWeight: '600', color: c.muted, marginTop: 2 },
    asked: { fontSize: 13, fontWeight: '600', color: c.muted },
    noteBox: { backgroundColor: c.bgSoft, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: c.line },
    noteLabel: { fontSize: 11.5, fontWeight: '800', color: c.muted, marginBottom: 3 },
    note: { fontSize: 14, fontWeight: '600', color: c.text, lineHeight: 20 },
    expired: { fontSize: 13.5, fontWeight: '700', color: c.terracottaDark },
    row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  });
