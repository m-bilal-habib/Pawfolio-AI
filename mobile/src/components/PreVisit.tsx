import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './BrandText';
import { showAlert, useToast } from '../feedback';
import { getPhoto } from '../media';
import { shadow } from '../pawfolio';
import { CHECKUP_QUESTIONS, CLINIC, looksUrgent, useData } from '../store';
import { Palette, useStyles, useTheme } from '../theme';
import { SheetModal } from './SheetModal';
import { Btn, Card, Chip, ChipRow, Field, ProgressBar, SectionTitle } from './ui';

export const SYMPTOM_CHIPS = [
  'Eating less', 'Eating more', 'Drinking more', 'Vomiting', 'Loose stool', 'Scratching', 'Limping', 'More tired',
  'Coughing', 'Sneezing', 'Normal appetite', 'Playful today',
];

export function callClinic() {
  Linking.openURL(`tel:${CLINIC.phone.replace(/\s/g, '')}`).catch(() => showAlert('Call the clinic', `Please call ${CLINIC.phone}`));
}

/** Banner shown when typed words sound urgent. It only nudges; it never decides how serious something is. */
export function UrgentNudge() {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.nudge}>
      <Text style={styles.nudgeTitle}>⚠️ This might need the clinic right away</Text>
      <Text style={styles.nudgeText}>Pawfolio cannot tell how serious something is. If you are worried, please call the clinic now.</Text>
      <Btn label={`Call ${CLINIC.name}`} icon="call" onPress={callClinic} small variant="danger" style={{ marginTop: 10 }} />
    </View>
  );
}

// ------------------------------------------------- Quick log / pre-visit note (O9)
export function QuickNoteSheet({ visible, petId, onClose }: { visible: boolean; petId: string; onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const toast = useToast();
  const { addNote, petById } = useData();
  const [text, setText] = useState('');
  const [chips, setChips] = useState<string[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [secs, setSecs] = useState(0);
  const [voice, setVoice] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!visible) {
      setText(''); setChips([]); setPhoto(null); setVoice(null); setRecording(false); setSecs(0);
    }
  }, [visible]);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const toggleRecord = () => {
    if (recording) {
      if (timer.current) clearInterval(timer.current);
      setRecording(false);
      setVoice(`Voice note ${fmt(secs)}`);
    } else {
      setSecs(0);
      setVoice(null);
      setRecording(true);
      timer.current = setInterval(() => setSecs((s) => s + 1), 1000);
    }
  };
  const canSave = !!text.trim() || chips.length > 0 || !!photo || !!voice;
  const save = () => {
    addNote({ petId, text: text.trim(), chips, photoUri: photo, voice });
    toast('Note saved. Your vet can see it before the visit ✓');
    onClose();
  };
  const pet = petById(petId);

  return (
    <SheetModal visible={visible} title="Quick note" onClose={onClose} onConfirm={save} confirmDisabled={!canSave}>
      <View style={{ gap: 18 }}>
        <Text style={styles.lead}>Tell the vet what you noticed about {pet?.name}. It is saved as “Reported by you · not verified”.</Text>
        <View style={{ gap: 10 }}>
          <Text style={styles.label}>What did you notice?</Text>
          <ChipRow wrap>
            {SYMPTOM_CHIPS.map((c) => (
              <Chip key={c} label={c} active={chips.includes(c)} onPress={() => setChips((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]))} />
            ))}
          </ChipRow>
        </View>
        <Field label="Add details (optional)" value={text} onChangeText={setText} multiline placeholder="e.g. Scratching the left ear since Monday" />
        {looksUrgent(text) && <UrgentNudge />}

        <View style={{ gap: 10 }}>
          <Text style={styles.label}>Photo</Text>
          {photo ? (
            <View>
              <Image source={{ uri: photo }} style={styles.photo} />
              <Pressable onPress={() => setPhoto(null)} style={styles.photoX} accessibilityLabel="Remove photo">
                <Ionicons name="close" size={16} color="#fff" />
              </Pressable>
            </View>
          ) : (
            <View style={styles.row2}>
              <Btn label="Take photo" icon="camera-outline" variant="secondary" small onPress={async () => setPhoto(await getPhoto('camera'))} style={styles.flex} />
              <Btn label="Gallery" icon="image-outline" variant="secondary" small onPress={async () => setPhoto(await getPhoto('library'))} style={styles.flex} />
            </View>
          )}
        </View>

        <View style={{ gap: 10 }}>
          <Text style={styles.label}>Voice note</Text>
          <Card tone="sand" style={styles.voiceCard}>
            <Pressable onPress={toggleRecord} style={[styles.mic, recording && { backgroundColor: colors.terracotta }]} accessibilityLabel={recording ? 'Stop recording' : 'Start recording'}>
              <Ionicons name={recording ? 'stop' : 'mic'} size={22} color={recording ? '#fff' : colors.onPrimary} />
            </Pressable>
            <View style={styles.flex}>
              <Text style={styles.voiceTitle}>{recording ? `Recording… ${fmt(secs)}` : voice ?? 'Tap the mic to record'}</Text>
              <Text style={styles.voiceSub}>Demo: the real microphone is connected with the backend.</Text>
            </View>
            {voice && !recording && (
              <Pressable onPress={() => setVoice(null)} hitSlop={8} accessibilityLabel="Remove voice note">
                <Ionicons name="trash-outline" size={20} color={colors.terracottaDark} />
              </Pressable>
            )}
          </Card>
        </View>
      </View>
    </SheetModal>
  );
}

// ------------------------------------------------- Improvement questions (#13)
export function CheckupSheet({ visible, petId, onClose }: { visible: boolean; petId: string; onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const toast = useToast();
  const { petById, saveCheckup, addNote } = useData();
  const pet = petById(petId);
  const qs = CHECKUP_QUESTIONS(pet?.name ?? 'your pet');
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [extra, setExtra] = useState('');
  useEffect(() => { if (!visible) { setAnswers({}); setExtra(''); } }, [visible]);
  const done = Object.keys(answers).length === qs.length;
  const save = () => {
    saveCheckup(petId, qs.map((q, i) => ({ q: q.q, a: answers[i] })));
    if (extra.trim()) addNote({ petId, text: extra.trim(), chips: [], photoUri: null, voice: null });
    toast('Answers saved for your vet ✓');
    onClose();
  };
  return (
    <SheetModal visible={visible} title="Quick questions" onClose={onClose} onConfirm={save} confirmDisabled={!done}>
      <View style={{ gap: 18 }}>
        <Text style={styles.lead}>Four taps help your vet see how {pet?.name} is doing since the last visit. Answers are “Reported by you · not verified”.</Text>
        {qs.map((q, i) => (
          <View key={q.q} style={{ gap: 10 }}>
            <Text style={styles.label}>{i + 1}. {q.q}</Text>
            <ChipRow wrap>
              {q.options.map((o) => (
                <Chip key={o} label={o} active={answers[i] === o} onPress={() => setAnswers((p) => ({ ...p, [i]: o }))} />
              ))}
            </ChipRow>
          </View>
        ))}
        {answers[3] === 'Yes, I will add a note' && <Field label="What did you notice?" value={extra} onChangeText={setExtra} multiline />}
        {looksUrgent(extra) && <UrgentNudge />}
      </View>
    </SheetModal>
  );
}

// ------------------------------------------------- Before-your-visit checklist (O8)
export function ChecklistCard({ petId }: { petId: string }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { checklist, toggleChecklist } = useData();
  const items = checklist.filter((c) => c.petId === petId);
  if (items.length === 0) return null;
  const done = items.filter((c) => c.done).length;
  return (
    <Card>
      <SectionTitle title="Before your next visit" />
      <Text style={styles.sub}>{done} of {items.length} done</Text>
      <View style={{ marginVertical: 10 }}>
        <ProgressBar ratio={done / items.length} />
      </View>
      {items.map((c) => (
        <Pressable key={c.id} onPress={() => toggleChecklist(c.id)} style={styles.checkRow} accessibilityRole="checkbox" accessibilityState={{ checked: c.done }}>
          <View style={[styles.box, c.done && styles.boxOn]}>{c.done && <Ionicons name="checkmark" size={16} color={colors.onPrimary} />}</View>
          <View style={styles.flex}>
            <Text style={[styles.checkText, c.done && { color: colors.doneMuted, textDecorationLine: 'line-through' }]}>{c.label}</Text>
            {c.done && c.auto && <Text style={styles.auto}>✓ Ticked automatically</Text>}
          </View>
        </Pressable>
      ))}
    </Card>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    lead: { fontSize: 15, fontWeight: '600', color: colors.muted, lineHeight: 22 },
    label: { fontSize: 15, fontWeight: '800', color: colors.text, lineHeight: 21 },
    sub: { fontSize: 13.5, fontWeight: '700', color: colors.muted },
    row2: { flexDirection: 'row', gap: 10 },
    photo: { width: '100%', height: 190, borderRadius: 18 },
    photoX: { position: 'absolute', top: 10, right: 10, width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
    voiceCard: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    mic: { width: 50, height: 50, borderRadius: 25, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', ...shadow },
    voiceTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
    voiceSub: { fontSize: 12, fontWeight: '600', color: colors.muted, marginTop: 2 },
    nudge: { backgroundColor: colors.terracottaSoft, borderRadius: 18, padding: 14, borderWidth: 1.5, borderColor: colors.terracotta },
    nudgeTitle: { fontSize: 15, fontWeight: '800', color: colors.terracottaDark },
    nudgeText: { fontSize: 13.5, fontWeight: '600', color: colors.terracottaDark, marginTop: 4, lineHeight: 19 },
    checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
    box: { width: 26, height: 26, borderRadius: 9, borderWidth: 2, borderColor: colors.tan, alignItems: 'center', justifyContent: 'center' },
    boxOn: { backgroundColor: colors.sage, borderColor: colors.sage },
    checkText: { fontSize: 15.5, fontWeight: '700', color: colors.text, lineHeight: 21 },
    auto: { fontSize: 12, fontWeight: '700', color: colors.sageDark, marginTop: 2 },
  });
