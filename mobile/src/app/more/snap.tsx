import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../components/BrandText';
import { CalendarPickerModal } from '../../components/CalendarPickerModal';
import { SheetModal } from '../../components/SheetModal';
import { Btn, Card, Chip, ChipRow, Field, IconTile, PetSwitcher, Pill, Screen, ScreenHeader, SectionTitle, Trust } from '../../components/ui';
import { addDays, fmtFull, fmtShort, fromISO, startOfToday, toISO } from '../../dates';
import { useToast } from '../../feedback';
import { getPhoto } from '../../media';
import { DocType, DocumentItem, useData } from '../../store';
import { Palette, useStyles, useTheme } from '../../theme';

const TYPES: { id: DocType; label: string; emoji: string }[] = [
  { id: 'lab', label: 'Lab report', emoji: '🧪' },
  { id: 'xray', label: 'X-ray / scan', emoji: '🩻' },
  { id: 'prescription', label: 'Prescription', emoji: '💊' },
  { id: 'vaccination', label: 'Vaccine booklet', emoji: '💉' },
  { id: 'report', label: 'Other clinic report', emoji: '📋' },
  { id: 'other', label: 'Something else', emoji: '📄' },
];
const VAX = ['Rabies', 'DHPP (combination)', 'Leptospirosis', 'Bordetella (kennel cough)', 'FVRCP', 'Other'];
const TIMES = ['8:00 AM', '12:00 PM', '2:00 PM', '8:00 PM'];

export default function SnapScreen() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ type?: string }>();
  const { activePetId, setActivePetId, petById, pets, addDocument, updateDocument, addVaccine, addReminder, documents } = useData();
  const pet = petById(activePetId) ?? pets[0];
  const [type, setType] = useState<DocType>((params.type as DocType) ?? 'lab');
  const [photos, setPhotos] = useState<string[]>([]);
  const [saved, setSaved] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const add = async (src: 'camera' | 'library') => {
    const u = await getPhoto(src);
    if (u) setPhotos((p) => [...p, u].slice(0, 6));
  };

  const save = () => {
    const t = TYPES.find((x) => x.id === type)!;
    const today = toISO(startOfToday());
    const id = addDocument({
      petId: pet.id, title: `${t.label} · ${fmtShort(startOfToday())}`, type, dateISO: today, uri: photos[0] ?? null, pages: photos.length,
      fields: [], confirmed: type === 'lab' || type === 'xray' || type === 'report' || type === 'other', searchText: `${t.label} ${pet.name}`,
    });
    toast('Saved instantly ✓ Searchable now');
    setSaved(id);
    setPhotos([]);
  };

  const savedDoc = saved ? documents.find((d) => d.id === saved) : undefined;
  const mine = documents.filter((d) => d.petId === pet.id && d.source === 'owner');
  const found = mine.filter((d) => !query.trim() || `${d.title} ${d.searchText ?? ''} ${d.fields.map((f) => f.value).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()));
  const needsConfirm = savedDoc && !savedDoc.confirmed;

  return (
    <Screen header={<ScreenHeader title="Snap to add" subtitle="Photograph it. It is saved straight away." back />}>
      <PetSwitcher value={pet.id} onChange={setActivePetId} />

      <Card style={{ gap: 14 }}>
        <Text style={styles.h}>1. What is it?</Text>
        <ChipRow wrap>{TYPES.map((t) => <Chip key={t.id} emoji={t.emoji} label={t.label} active={type === t.id} onPress={() => setType(t.id)} />)}</ChipRow>
      </Card>

      <Card style={{ gap: 14 }}>
        <Text style={styles.h}>2. Take or choose photos</Text>
        <View style={styles.pagesRow}>
          {photos.map((p, i) => (
            <View key={p + i} style={styles.thumbWrap}>
              <Image source={{ uri: p }} style={styles.thumb} />
              <Pressable onPress={() => setPhotos((x) => x.filter((_, j) => j !== i))} style={styles.thumbX} accessibilityLabel="Remove page"><Ionicons name="close" size={14} color="#fff" /></Pressable>
            </View>
          ))}
          {photos.length < 6 && (
            <Pressable onPress={() => add('camera')} style={styles.addTile} accessibilityRole="button" accessibilityLabel="Take a photo">
              <Ionicons name="camera" size={26} color={colors.tanInk} />
              <Text style={styles.addText}>{photos.length ? 'Add page' : 'Take photo'}</Text>
            </Pressable>
          )}
        </View>
        <Btn label="Choose from gallery" icon="image-outline" variant="secondary" small onPress={() => add('library')} />
        <Btn label={photos.length ? `Save ${photos.length} ${photos.length === 1 ? 'page' : 'pages'}` : 'Add a photo first'} icon="cloud-upload-outline" disabled={photos.length === 0} onPress={save} />
        <Text style={styles.note}>Saved instantly as “Reported by you · not verified”. You only confirm the details that create reminders or vaccine entries.</Text>
      </Card>

      {savedDoc && (
        <Card tone={needsConfirm ? 'accent' : 'sage'} delay={0} style={{ gap: 10 }}>
          <View style={styles.row}>
            <IconTile emoji="✅" />
            <View style={styles.flex}>
              <Text style={styles.h}>Saved: {savedDoc.title}</Text>
              <Text style={styles.note}>{savedDoc.pages} {savedDoc.pages === 1 ? 'page' : 'pages'} · searchable in Timeline</Text>
            </View>
          </View>
          {needsConfirm ? (
            <>
              <Text style={styles.note}>
                {savedDoc.type === 'vaccination' ? 'Please confirm which vaccine and when it was given. This adds it to the card.' : 'Please confirm the medicine and time. This sets a daily reminder.'}
              </Text>
              <ConfirmSheetTrigger doc={savedDoc} petId={pet.id} onDone={() => setSaved(null)} addVaccine={addVaccine} addReminder={addReminder} updateDocument={updateDocument} />
            </>
          ) : (
            <Btn label="Open in timeline" small variant="secondary" onPress={() => router.push({ pathname: '/timeline', params: { doc: savedDoc.id } })} />
          )}
        </Card>
      )}

      <SectionTitle title={`Added by you · ${mine.length}`} />
      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Search your uploads…" placeholderTextColor={colors.muted} style={styles.searchInput} />
      </View>
      {found.length === 0 ? <Text style={styles.empty}>{mine.length ? 'No match.' : 'Nothing yet. Your photos will appear here.'}</Text> : found.map((d) => (
        <Card key={d.id} onPress={() => router.push({ pathname: '/timeline', params: { doc: d.id } })} style={styles.row}>
          {d.uri ? <Image source={{ uri: d.uri }} style={styles.listThumb} /> : <IconTile emoji={TYPES.find((t) => t.id === d.type)?.emoji ?? '📄'} />}
          <View style={styles.flex}>
            <Text style={styles.h}>{d.title}</Text>
            <Text style={styles.note}>{fmtFull(fromISO(d.dateISO))} · {d.pages} {d.pages === 1 ? 'page' : 'pages'}</Text>
            <View style={{ marginTop: 6, flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              <Trust verified={false} />
              {!d.confirmed && <Pill label="To confirm" icon="alert-circle-outline" />}
            </View>
          </View>
        </Card>
      ))}
    </Screen>
  );
}

function ConfirmSheetTrigger({ doc, petId, onDone, addVaccine, addReminder, updateDocument }: {
  doc: DocumentItem; petId: string; onDone: () => void;
  addVaccine: ReturnType<typeof useData>['addVaccine']; addReminder: ReturnType<typeof useData>['addReminder']; updateDocument: ReturnType<typeof useData>['updateDocument'];
}) {
  const toast = useToast();
  const styles = useStyles(makeStyles);
  const [open, setOpen] = useState(false);
  const [vax, setVax] = useState('');
  const [given, setGiven] = useState(toISO(startOfToday()));
  const [due, setDue] = useState<string | null>(null);
  const [cal, setCal] = useState<'given' | 'due' | null>(null);
  const [med, setMed] = useState('');
  const [time, setTime] = useState('8:00 AM');
  const isVax = doc.type === 'vaccination';
  const valid = isVax ? !!vax.trim() : !!med.trim();

  const confirm = () => {
    if (isVax) {
      addVaccine({ petId, name: vax.trim(), givenISO: given, nextDueISO: due ?? undefined, docId: doc.id });
      updateDocument(doc.id, { confirmed: true, fields: [{ label: 'Vaccine', value: vax.trim() }, { label: 'Date given', value: fmtFull(fromISO(given)) }] });
      toast('Added to the vaccination card ✓');
    } else {
      addReminder({ type: 'medicine', petId, repeat: 'Daily', dateLabel: 'Every day', time, message: `${med.trim()} 💊`, active: true });
      updateDocument(doc.id, { confirmed: true, fields: [{ label: 'Medicine', value: med.trim() }, { label: 'Reminder', value: `Daily at ${time}` }] });
      toast('Reminder set. It now shows on Today ✓');
    }
    setOpen(false);
    onDone();
  };
  return (
    <>
      <Btn label="Confirm details" icon="checkmark-circle-outline" onPress={() => setOpen(true)} />
      <SheetModal visible={open} title="Confirm details" onClose={() => setOpen(false)} onConfirm={confirm} confirmDisabled={!valid}>
        <View style={{ gap: 18 }}>
          {isVax ? (
            <>
              <Text style={styles.label}>Which vaccine?</Text>
              <ChipRow wrap>{VAX.map((v) => <Chip key={v} label={v} active={vax === v} onPress={() => setVax(v === 'Other' ? '' : v)} />)}</ChipRow>
              <Field label="Or type the name" value={vax} onChangeText={setVax} />
              <Text onPress={() => setCal('given')} style={styles.dateBtn} accessibilityRole="button">📅 Given: {fmtFull(fromISO(given))}</Text>
              <Text onPress={() => setCal('due')} style={styles.dateBtn} accessibilityRole="button">🔁 Next due: {due ? fmtFull(fromISO(due)) : 'Choose (optional)'}</Text>
              <ChipRow wrap><Chip label="In 1 year" onPress={() => setDue(toISO(addDays(fromISO(given), 365)))} /></ChipRow>
              <CalendarPickerModal visible={cal !== null} selectedDate={fromISO(cal === 'due' ? due ?? given : given)} title={cal === 'due' ? 'Next due' : 'Date given'} onSelectDate={(d) => (cal === 'due' ? setDue(toISO(d)) : setGiven(toISO(d)))} onClose={() => setCal(null)} />
            </>
          ) : (
            <>
              <Field label="Medicine name" value={med} onChangeText={setMed} placeholder="As written on the prescription" required />
              <Text style={styles.label}>Remind me every day at</Text>
              <ChipRow wrap>{TIMES.map((t) => <Chip key={t} label={t} active={time === t} onPress={() => setTime(t)} />)}</ChipRow>
              <Text style={styles.note}>Doses and amounts are not read from the photo. Follow your vet's instructions.</Text>
            </>
          )}
        </View>
      </SheetModal>
    </>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 13 },
    h: { fontSize: 16.5, fontWeight: '800', color: colors.text },
    label: { fontSize: 14.5, fontWeight: '800', color: colors.text },
    note: { fontSize: 13, fontWeight: '600', color: colors.muted, lineHeight: 19 },
    empty: { fontSize: 14, fontWeight: '600', color: colors.muted, textAlign: 'center', paddingVertical: 14 },
    pagesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    thumbWrap: { width: 78, height: 98 },
    thumb: { width: 78, height: 98, borderRadius: 12, backgroundColor: colors.bgSoft },
    thumbX: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
    addTile: { width: 78, height: 98, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.tan, backgroundColor: colors.bgSoft, alignItems: 'center', justifyContent: 'center', gap: 4 },
    addText: { fontSize: 11.5, fontWeight: '800', color: colors.tanInk, textAlign: 'center' },
    listThumb: { width: 46, height: 58, borderRadius: 10 },
    search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 },
    searchInput: { flex: 1, fontSize: 15.5, fontWeight: '600', color: colors.text, paddingVertical: 12 },
    dateBtn: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 14, fontSize: 15.5, fontWeight: '700', color: colors.text, overflow: 'hidden' },
  });
